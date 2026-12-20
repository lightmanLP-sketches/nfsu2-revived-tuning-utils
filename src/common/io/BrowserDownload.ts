// Saves a text file through the browser's download link without waiting for a
// server round-trip. Used by targets that run on an ordinary web page.
export class BrowserDownload {
  saveText(text: string, fileName: string, mime = 'text/plain;charset=utf-8'): void {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    (document.body || document.documentElement).appendChild(link);
    link.click();
    setTimeout(() => {
      link.remove();
      URL.revokeObjectURL(url);
    }, 2000);
  }
}
