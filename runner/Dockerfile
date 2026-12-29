FROM maven:3.9.11-eclipse-temurin-21-noble
COPY --chown=65534:65534 node /usr/local/bin/node
COPY --chown=65534:65534 repository /opt/repository
COPY --chown=65534:65534 node_modules /opt/node_modules
ENV HOME=/tmp
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT []
