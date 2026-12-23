// REG-0054: a class method read off its object without its owner fails only when it runs.
// The types do not notice, so the whole source is searched for it.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import type TS from 'typescript';

const ts = createRequire(path.resolve('package.json'))('typescript') as typeof TS;

/** Does the method use `this`? Arrow functions inside it share it, plain functions do not. */
function usesThis(method: TS.MethodDeclaration): boolean {
  let isUsed = false;
  const visit = (node: TS.Node): void => {
    if (node.kind === ts.SyntaxKind.ThisKeyword) isUsed = true;
    if (!ts.isFunctionDeclaration(node) && !ts.isFunctionExpression(node)) ts.forEachChild(node, visit);
  };
  if (method.body) ts.forEachChild(method.body, visit);
  return isUsed;
}

const needsOwner = (symbol: TS.Symbol | undefined): boolean =>
  !!symbol?.declarations?.some(
    (each) =>
      ts.isMethodDeclaration(each) &&
      ts.isClassLike(each.parent) &&
      !each.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword) &&
      usesThis(each),
  );

const isCalled = (node: TS.PropertyAccessExpression): boolean =>
  ts.isCallExpression(node.parent) && node.parent.expression === node;

function detachedIn(file: TS.SourceFile, types: TS.TypeChecker): string[] {
  const found: string[] = [];
  const report = (node: TS.Node): void => {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${path.relative('.', file.fileName)}:${line + 1} ${node.getText()}`);
  };
  const visit = (node: TS.Node): void => {
    if (ts.isPropertyAccessExpression(node)) {
      // `!section.click` only asks whether it is there
      const isAsked = ts.isPrefixUnaryExpression(node.parent);
      const isReached = ts.isPropertyAccessExpression(node.parent);
      if (!isCalled(node) && !isAsked && !isReached && needsOwner(types.getSymbolAtLocation(node.name))) report(node);
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = (node.propertyName ?? node.name).getText();
      if (needsOwner(types.getTypeAtLocation(node.parent).getProperty(name))) report(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

test('no class method is passed on without its owner (REG-0054)', () => {
  const read = ts.readConfigFile('tsconfig.blackbox.json', ts.sys.readFile);
  const { fileNames, options } = ts.parseJsonConfigFileContent(read.config, ts.sys, '.');
  const program = ts.createProgram(fileNames, options);
  const own = program.getSourceFiles().filter((file) => {
    const place = path.relative('.', file.fileName).split(path.sep).join('/');
    return !file.isDeclarationFile && place.startsWith('src/') && !place.startsWith('src/meta/');
  });
  assert.ok(own.length > 100, 'the source was not read');
  assert.deepEqual(own.flatMap((file) => detachedIn(file, program.getTypeChecker())), []);
});
