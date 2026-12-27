// Stands in for Cloudinary's upload_stream: records nothing outside the process
// and imitates "overwrite: false" for an already stored public_id.
import { v2 as cloudinary } from "cloudinary";
import { Writable } from "node:stream";

const stored = new Map();
cloudinary.uploader.upload_stream = (options, done) =>
  new Writable({
    write: (_chunk, _encoding, next) => next(),
    final(next) {
      const id = `${options.folder}/${options.public_id}`;
      const existing = stored.has(id);
      if (!existing || options.overwrite !== false) {
        stored.set(id, `https://res.cloudinary.com/test/image/upload/v${stored.size + 1}/${id}.png`);
      }
      done(undefined, { secure_url: stored.get(id), existing });
      next();
    }
  });
