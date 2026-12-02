#!/usr/bin/env bash
# Deploys the Blomiva Library to Meteor Galaxy (free plan).
# Usage: ./deploy.sh [name]   (default: blomiva-library)
# Run this inside a project created with `meteor create` (see README.md).
set -euo pipefail
NAME="${1:-blomiva-library}"
meteor deploy "$NAME.meteorapp.com" --free --mongo
echo "Install page: https://$NAME.meteorapp.com/offline/get.html"
echo "Download:     https://$NAME.meteorapp.com/downloads/blomiva-library.tar.gz"
