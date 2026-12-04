package br.edu.unifal.readingtracker.seed;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import br.edu.unifal.readingtracker.model.Theme;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Every record of the official seed passes the server rules (roadmap, Section 6). Each author, book
 * and reading is sent back unchanged with {@code PUT}: if any of them broke a rule, the user could
 * not save it again from the interface without changing it.
 */
@SpringBootTest
@AutoConfigureMockMvc
class SeedPassesServerRulesTests {

	@Autowired
	MockMvc mvc;

	@Autowired
	SeedLoader seedLoader;

	@Autowired
	ObjectMapper json;

	@BeforeEach
	void loadSeed() {
		seedLoader.clear();
		seedLoader.load();
	}

	@Test
	void everyAuthorBookAndReadingCanBeSavedUnchanged() throws Exception {
		assertThat(resaveAll("authors")).isEqualTo(101);
		assertThat(resaveAll("books")).isEqualTo(143);
		assertThat(resaveAll("readings")).isEqualTo(143);
	}

	/** Themes have no PUT: the theme rules are checked directly (required, length, unique ignoring case). */
	@Test
	void everyThemeFollowsTheThemeRules() throws Exception {
		JsonNode themes = getJson("/api/themes");
		Set<String> names = new HashSet<>();
		for (JsonNode theme : themes) {
			String name = theme.get("name").asString();
			assertThat(name).as("theme %s", theme.get("id")).isNotBlank().isEqualTo(name.trim());
			assertThat(name.length()).isLessThanOrEqualTo(Theme.NAME_MAX_LENGTH);
			assertThat(names.add(name.toLowerCase(Locale.ROOT))).as("duplicate theme %s", name).isTrue();
		}
		assertThat(names).hasSize(135);
	}

	private int resaveAll(String collection) throws Exception {
		JsonNode records = getJson("/api/" + collection);
		for (JsonNode record : records) {
			String body = json.writeValueAsString(record);
			MvcResult result = mvc.perform(put("/api/" + collection + "/" + record.get("id").asLong())
					.contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
			assertThat(result.getResponse().getStatus())
					.as("%s %s: %s", collection, body, result.getResponse().getContentAsString())
					.isEqualTo(200);
			assertThat(json.readTree(result.getResponse().getContentAsString())).isEqualTo(record);
		}
		return records.size();
	}

	private JsonNode getJson(String url) throws Exception {
		return json.readTree(mvc.perform(get(url)).andReturn().getResponse().getContentAsString());
	}

}
