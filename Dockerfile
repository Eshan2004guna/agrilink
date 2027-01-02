# syntax=docker/dockerfile:1
# Build React first; package its generated assets into the Spring Boot jar.
FROM node:24-bookworm-slim AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig*.json ./
COPY public/ public/
COPY src/ src/
RUN npm run build

FROM maven:3-eclipse-temurin-25-noble AS backend
WORKDIR /build/backend
COPY backend/pom.xml ./
COPY backend/src/ src/
COPY --from=frontend /build/dist/ src/main/resources/static/
RUN mvn -B -DskipTests package

FROM eclipse-temurin:25-jre-noble AS runtime
WORKDIR /app
# Small demo instance: cap heap, DB pool and Tomcat threads.
# JAVA_TOOL_OPTIONS and environment settings can be overridden by the host.
ENV SPRING_PROFILES_ACTIVE=prod \
    PORT=10000 \
    JAVA_TOOL_OPTIONS="-Xms64m -Xmx256m -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError" \
    DB_POOL_MAX_SIZE=4 \
    DB_POOL_MIN_IDLE=0 \
    SERVER_TOMCAT_THREADS_MAX=30 \
    SERVER_TOMCAT_THREADS_MIN_SPARE=2
COPY --from=backend --chown=10001:10001 /build/backend/target/*.jar /app/app.jar
USER 10001:10001
EXPOSE 10000
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
