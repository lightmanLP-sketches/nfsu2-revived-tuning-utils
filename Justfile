# Repo tasks. Run `just` to list them.

# List available recipes.
default:
    @just --list

# Install Node dependencies.
install:
    npm install

# Install the manual's Python dependencies and fonts (uses the current Python).
manual-deps:
    python -m pip install playwright pypdf pillow
    python -m playwright install chromium
    git lfs pull

# Build all targets and site pages.
build:
    npm run build

# Run the test suite.
test:
    npm test

# Type-check TypeScript sources.
typecheck:
    npm run typecheck

# Run typecheck and tests.
check: typecheck test

# Build the feature manual PDF.
manual:
    npm run manual

# Retake analyzer manual pictures: just manual-screenshots recording.csv [more...]
manual-screenshots *args:
    python src/meta/docs/screenshots.py {{args}}

# Run the performance harness: just perf pipeline file.csv
perf *args:
    npm run perf -- {{args}}

# Snapshot or diff the nfsu2.xyz documentation: just game-docs snapshot
game-docs *args:
    npm run game-docs -- {{args}}

# Preview the live widget Arrange overlays UI.
widget-preview *args:
    python src/meta/scripts/widget-arrange-live-preview.py {{args}}

# Road outline pipeline: just road-pipeline --image C:/maps/4000.png --stage all
road-pipeline *args:
    python src/meta/scripts/run_pipeline.py {{args}}

# Build the QGIS road mask: just mask-qgis C:/maps/4000.png
mask-qgis image:
    python src/meta/scripts/mask_qgis.py {{image}}

# Extract what the game's tuning sliders do: just game-tuning SPEED2.EXE GLOBALB.LZC
game-tuning exe glob:
    python src/meta/scripts/game_tuning.py {{exe}} {{glob}}

# Extract what fitted parts make of a car: just game-parts SPEED2.EXE GLOBALB.LZC
game-parts exe glob:
    python src/meta/scripts/game_parts.py {{exe}} {{glob}}

# Extract real road widths and barriers from track files.
game-tracks *paths:
    python src/meta/scripts/game_tracks.py {{paths}}

# Download and export live track map textures.
extract-maps *args:
    python src/meta/scripts/extract-live-maps.py {{args}}

# Serve the built landing locally.
serve port="8000":
    python -m http.server {{port}} --directory build/landing

# Show git status.
status:
    git status --short --branch

# Show recent commits.
log n="10":
    git log --oneline -{{n}}

# Fetch and prune remotes.
sync:
    git fetch --prune

# Clean build output.
clean:
    rm -rf build

# Clean temporary test/perf output.
clean-tmp:
    rm -rf .tmp/test .tmp/perf
