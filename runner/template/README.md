# Generated project board

The DevForge starter supplies a Spring Boot API, a React board and the approved scope in project.json.
All starters support card creation, movement, persistence and editor/viewer access. The expense tracker
also stores integer cents and totals all expenses. The inventory tracker stores whole units and highlights
items with five or fewer remaining. An editor can adjust these values while the card is in any column.
Use GET /summary to retrieve totalCents, stock and lowStockCount, calculated across every card.

The acceptance suite checks these behaviors and the rendering of each approved criterion.
Additional domain behavior requires implementation.

## Local setup

Install JDK 21+, Maven 3.9.11+ and Node 24. In the source directory run

```sh
npm ci
npm run build
mvn package
java -jar target/board.jar
```

Open the server on port 8080. The default database is a persistent local H2 file.
For PostgreSQL set DATABASE_URL to a JDBC PostgreSQL URL and set SPRING_DATASOURCE_USERNAME and
SPRING_DATASOURCE_PASSWORD before startup. SQL initialization adds the cards table if it is missing.
Set BOARD_EDITOR_TOKEN to a private value to enable editor actions. Without a token the app is read-only.
Keep the demo local. It does not provide user accounts or production authentication.

## Browser acceptance

Run the built application on an empty disposable database with
`BOARD_EDITOR_TOKEN=localqa DATABASE_URL=jdbc:h2:mem:browser java -jar target/board.jar`.
In another shell run `npm test`. To use installed Chrome set CHROME to its executable path.
The test creates and moves a card, reloads, then checks that a viewer is forbidden from editing.

## Handover

The downloaded archive includes the sources, test-report.json and branch.bundle.
Use `git clone branch.bundle board` to restore the reviewed branch with its test-first history.
When present, verify the signed commit and local Docker image ID in release.json with
`openssl pkeyutl -verify -pubin -inkey public.pem -in release.json -sigfile release.sig -rawin`.
Use the platform's public key from a trusted channel to authenticate the signer independently.
