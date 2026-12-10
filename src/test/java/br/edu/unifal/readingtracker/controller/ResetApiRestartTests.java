package br.edu.unifal.readingtracker.controller;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;

import br.edu.unifal.readingtracker.ReadingTrackerApplication;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Over real HTTP with an H2 file database: after a reset, the restored data is what the application
 * finds when it starts again, and the startup does not load the seed a second time.
 */
class ResetApiRestartTests {

	@TempDir
	Path dataDir;

	private final HttpClient http = HttpClient.newHttpClient();
	private final ObjectMapper json = new ObjectMapper();

	@Test
	void resetSurvivesRestart() throws Exception {
		try (ConfigurableApplicationContext firstRun = start()) {
			HttpResponse<String> created = send(HttpRequest.newBuilder(uri(firstRun, "/api/books"))
					.header("Content-Type", "application/json")
					.POST(HttpRequest.BodyPublishers.ofString("{\"title\":\"Apagado pelo reset\"}")));
			assertThat(created.statusCode()).isEqualTo(201);
			HttpResponse<String> reset = send(HttpRequest.newBuilder(uri(firstRun, "/api/reset"))
					.POST(HttpRequest.BodyPublishers.noBody()));
			assertThat(reset.statusCode()).isEqualTo(204);
		}

		// Second start: the seed is not loaded again (no duplicates) and the user's book is gone
		try (ConfigurableApplicationContext secondRun = start()) {
			JsonNode books = getJson(secondRun, "/api/books");
			assertThat(books.size()).isEqualTo(143);
			assertThat(books.findValuesAsString("title")).doesNotContain("Apagado pelo reset");
			assertThat(getJson(secondRun, "/api/readings").size()).isEqualTo(143);
		}
	}

	private ConfigurableApplicationContext start() {
		return new SpringApplicationBuilder(ReadingTrackerApplication.class).run(
				"--server.port=0",
				"--readingtracker.seed.enabled=true",
				"--spring.jpa.hibernate.ddl-auto=update",
				"--spring.datasource.url=jdbc:h2:file:" + dataDir.resolve("readingtracker").toAbsolutePath());
	}

	private static URI uri(ConfigurableApplicationContext context, String path) {
		int port = ((WebServerApplicationContext) context).getWebServer().getPort();
		return URI.create("http://localhost:" + port + path);
	}

	private HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
		return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
	}

	private JsonNode getJson(ConfigurableApplicationContext context, String path) throws Exception {
		HttpResponse<String> response = send(HttpRequest.newBuilder(uri(context, path)).GET());
		assertThat(response.statusCode()).isEqualTo(200);
		return json.readTree(response.body());
	}

}
