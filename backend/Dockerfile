FROM gradle:8.14.3-jdk21 AS build
WORKDIR /home/gradle/project
COPY --chown=gradle:gradle settings.gradle build.gradle ./
COPY --chown=gradle:gradle src ./src
RUN --mount=type=cache,target=/home/gradle/.gradle,uid=1000,gid=1000 gradle --no-daemon bootJar

FROM eclipse-temurin:21-jre
RUN groupadd --system app && useradd --system --gid app app && mkdir -p /app/images && chown app:app /app/images
WORKDIR /app
COPY --from=build /home/gradle/project/build/libs/app.jar /app/app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
