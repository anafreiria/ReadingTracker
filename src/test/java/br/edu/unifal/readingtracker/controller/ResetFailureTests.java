package br.edu.unifal.readingtracker.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import br.edu.unifal.readingtracker.repository.BookRepository;
import br.edu.unifal.readingtracker.repository.ReadingRepository;
import br.edu.unifal.readingtracker.repository.ThemeRepository;
import br.edu.unifal.readingtracker.seed.SeedData;
import br.edu.unifal.readingtracker.seed.SeedLoader;

/**
 * If loading the seed fails halfway through a reset, the 500 response comes in the usual error format
 * and nothing changes: the records deleted by the reset come back and the user's records stay.
 */
@SpringBootTest
@AutoConfigureMockMvc
class ResetFailureTests {

	@Autowired
	MockMvc mvc;

	@MockitoSpyBean
	SeedLoader seedLoader;

	@Autowired
	ThemeRepository themes;

	@Autowired
	BookRepository books;

	@Autowired
	ReadingRepository readings;

	@BeforeEach
	void loadSeed() {
		seedLoader.clear();
		seedLoader.load();
	}

	@Test
	void failedResetChangesNothing() throws Exception {
		mvc.perform(post("/api/themes").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Tema do usuário\"}"))
				.andExpect(status().isCreated());
		doThrow(new IllegalStateException("simulated failure")).when(seedLoader).load(any(SeedData.class));

		mvc.perform(post("/api/reset"))
				.andExpect(status().isInternalServerError())
				.andExpect(jsonPath("$.status").value(500))
				.andExpect(jsonPath("$.errors.length()").value(0));

		assertThat(themes.existsByNameIgnoreCase("Tema do usuário")).isTrue();
		assertThat(themes.count()).isEqualTo(136);
		assertThat(books.count()).isEqualTo(143);
		assertThat(readings.count()).isEqualTo(143);
	}

}
