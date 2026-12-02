# Blomiva Library: Galaxy project

This folder holds the app ready for Meteor Galaxy's free plan.
Meteor serves the files in `public/`, so no server code is needed.

## Deploy (first time)

1. Install Meteor: `curl https://install.meteor.com/ | sh` (Windows: use the installer at meteor.com).
2. Create a Meteor project next to this folder:
   `meteor create blomiva-host`
3. Copy the `public` folder from here into that project:
   `cp -r blomiva-library/public/. blomiva-host/public/`
4. Go into the project and test it:
   `cd blomiva-host && meteor run`
   Open http://localhost:3000/offline/get.html
5. Deploy to Galaxy's free plan (if the name is taken, add a short suffix such as blomiva-library-yourname):
   `meteor deploy blomiva-library.meteorapp.com --free --mongo`

## Links to share

- Install page: https://blomiva-library.meteorapp.com/offline/get.html
- Download: https://blomiva-library.meteorapp.com/downloads/blomiva-library.tar.gz

## Update

1. Improve the source in the source package (`blomiva-library-source`).
2. Bump the cache name in `app/sw.js` (for example `blomiva-offline-v24`).
3. Copy the new `app` files into `blomiva-host/public/offline/`.
4. Run `meteor deploy` again.

Keep the `builder` folder out of `public/`, because everything in `public/` is visible to anyone.
