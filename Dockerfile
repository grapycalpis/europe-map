FROM node:24-alpine AS atlas-builder
WORKDIR /src
ARG GITHUB_SHA
COPY site/ site/
COPY data/europe/ data/europe/
COPY scripts/europe/ scripts/europe/
COPY LICENSE ./
RUN node scripts/europe/build.mjs

FROM nginx:stable-alpine
COPY --from=atlas-builder --chmod=a+rX /src/_site/ /usr/share/nginx/html/
EXPOSE 80
