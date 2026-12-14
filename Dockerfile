FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests

FROM eclipse-temurin:21-jre
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home --uid 10001 minimundo \
    && mkdir -p /data \
    && chown minimundo /data
WORKDIR /app
COPY --from=build /workspace/target/mini-mundo.jar app.jar
USER minimundo
ENV SERVER_PORT=8080 \
    DB_URL=jdbc:h2:file:/data/minimundo
EXPOSE 8080
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD ["sh", "-c", "curl -fsS http://localhost:${SERVER_PORT}/actuator/health || exit 1"]
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
