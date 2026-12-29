FROM maven:3.9.11-eclipse-temurin-21-noble@sha256:6fdc855a6ed81d288ca7ca37ac6ff5e9308b612485c0801d70b25a858c83d237
COPY --chown=65534:65534 node /usr/local/bin/node
COPY --chown=65534:65534 repository /opt/repository
COPY --chown=65534:65534 node_modules /opt/node_modules
ENV HOME=/tmp
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT []
