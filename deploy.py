#!/usr/bin/env python3
# Copies the app into the Meteor project and deploys it to Galaxy.
import os, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
APP = HERE / "blomiva-library" / "public" / "offline"
HOST = HERE / "blomiva-host"
NAME = sys.argv[1] if len(sys.argv) > 1 else "blomiva-library"

if not (HOST / ".meteor").exists():
    sys.exit("blomiva-host is not a Meteor project. Run: meteor create blomiva-host")
if not APP.exists():
    sys.exit("Missing blomiva-library/public/offline. Extract the Galaxy package first.")

target = HOST / "public" / "offline"
if target.exists():
    shutil.rmtree(target)
shutil.copytree(APP, target)
print("Copied the app into", target)

subprocess.run(["meteor", "deploy", f"{NAME}.meteorapp.com", "--free", "--mongo"],
               cwd=HOST, check=True)
print(f"Install page: https://{NAME}.meteorapp.com/offline/get.html")