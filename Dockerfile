FROM node:24-slim
WORKDIR /app
COPY package.json server.js db.js jaipur-data.js rajasthan-data.js public-bundle.json unpack.js ./
RUN node unpack.js && rm -f public-bundle.json unpack.js
ENV NODE_ENV=production
EXPOSE 10000
CMD ["node", "server.js"]
