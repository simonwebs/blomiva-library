#!/usr/bin/env python3
# Copies the app into the Meteor project blomiva-host and deploys it to Galaxy.
# Save this file inside the blomiva-library folder and run it from there.
import shutil, subprocess, sys
from pathlib import Path

SRC = Path(__file__).resolve().parent        # the blomiva-library folder
HOST = SRC / "blomiva-host"                  # the Meteor project inside this folder
NAME = sys.argv[1] if len(sys.argv) > 1 else "blomiva-library"
SKIP = {".git", ".gitignore", "builder", "public", "README.md", "deploy.py",
        "__pycache__", ".DS_Store", "blomiva-host"}

APP_DIRS = [SRC / "public" / "offline", SRC / "offline", SRC]
app_dir = next((d for d in APP_DIRS if (d / "index.html").exists()), None)
if app_dir is None:
    sys.exit("Could not find index.html in blomiva-library.")
if not (HOST / ".meteor").exists():
    sys.exit("blomiva-host is not a Meteor project. Run: cd blomiva-library && meteor create blomiva-host")

app_files = [p for p in app_dir.iterdir() if p.name not in SKIP]
target = HOST / "public" / "offline"
if target.exists():
    shutil.rmtree(target)
target.mkdir(parents=True)
for item in app_files:
    dest = target / item.name
    if item.is_dir():
        shutil.copytree(item, dest)
    else:
        shutil.copy2(item, dest)
print("Copied the app to", target)

downloads = SRC / "public" / "downloads"
if downloads.exists():
    shutil.rmtree(HOST / "public" / "downloads", ignore_errors=True)
    shutil.copytree(downloads, HOST / "public" / "downloads")

subprocess.run(["meteor", "deploy", f"{NAME}.meteorapp.com", "--free", "--mongo"],
               cwd=HOST, check=True)
print(f"Install page: https://{NAME}.meteorapp.com/offline/get.html")