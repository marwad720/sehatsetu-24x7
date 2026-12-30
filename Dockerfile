FROM node:24-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js db.js db-adapter.js jaipur-data.js rajasthan-data.js supabase_schema.sql public-bundle.json unpack.js ./
RUN node unpack.js && rm -f public-bundle.json unpack.js
ENV NODE_ENV=production
EXPOSE 10000
CMD ["node", "server.js"]
