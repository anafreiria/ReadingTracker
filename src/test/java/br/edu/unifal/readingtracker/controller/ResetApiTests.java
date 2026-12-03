package br.edu.unifal.readingtracker.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.function.ToLongFunction;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import br.edu.unifal.readingtracker.model.Book;
import br.edu.unifal.readingtracker.repository.AuthorRepository;
import br.edu.unifal.readingtracker.repository.BookRepository;
import br.edu.unifal.readingtracker.repository.CountryRepository;
import br.edu.unifal.readingtracker.repository.ReadingRepository;
import br.edu.unifal.readingtracker.repository.ThemeRepository;
import br.edu.unifal.readingtracker.seed.SeedLoader;

/** {@code POST /api/reset} (FR-07): every change is undone and seed.json is loaded again. */
@SpringBootTest
@AutoConfigureMockMvc
class ResetApiTests {

	@Autowired
	MockMvc mvc;

	@Autowired
	SeedLoader seedLoader;

	@Autowired
	CountryRepository countries;

	@Autowired
	ThemeRepository themes;

	@Autowired
	AuthorRepository authors;

	@Autowired
	BookRepository books;

	@Autowired
	ReadingRepository readings;

	@Autowired
	TransactionTemplate transaction;

	@BeforeEach
	void loadSeed() {
		seedLoader.clear();
		seedLoader.load();
	}

	@Test
	void resetUndoesEveryChangeAndAnswers204WithoutBody() throws Exception {
		long stoner = bookId("Stoner");
		long anotherBook = bookId("Dom Quixote (adaptação)");
		long seedReading = readings.findByBook_IdOrderByIdAsc(stoner).getFirst().getId();

		// create, edit and delete records of every kind
		send(post("/api/themes"), "{\"name\":\"Tema criado no teste\"}");
		send(post("/api/authors"), "{\"name\":\"Autor criado no teste\"}");
		send(post("/api/books"), "{\"title\":\"Livro criado no teste\",\"firstReading\":{\"status\":\"Reading\"}}");
		send(put("/api/books/" + stoner), "{\"title\":\"Stoner editado\"}");
		mvc.perform(delete("/api/readings/" + seedReading)).andExpect(status().isNoContent());
		mvc.perform(delete("/api/books/" + anotherBook)).andExpect(status().isNoContent());

		mvc.perform(post("/api/reset"))
				.andExpect(status().isNoContent())
				.andExpect(content().string(""));

		assertSeedCounts();
		assertThat(titles()).contains("Stoner", "Dom Quixote (adaptação)")
				.doesNotContain("Stoner editado", "Livro criado no teste");
		assertThat(themes.existsByNameIgnoreCase("Tema criado no teste")).isFalse();
		assertThat(authors.findAll()).noneMatch(author -> author.getName().equals("Autor criado no teste"));
	}

	@Test
	void restoredRecordsKeepTheirSeedValuesAndLinks() throws Exception {
		send(put("/api/books/" + bookId("Stoner")), "{\"title\":\"Stoner\"}");

		mvc.perform(post("/api/reset")).andExpect(status().isNoContent());

		long stoner = bookId("Stoner");
		transaction.executeWithoutResult(status -> {
			Book book = books.findById(stoner).orElseThrow();
			assertThat(book.getPublicationYear()).isEqualTo(1965);
			assertThat(book.getAuthors()).extracting(author -> author.getName()).containsExactly("John Williams");
			assertThat(book.getAuthors().getFirst().getCountry()).isNotNull();
			assertThat(book.getThemes()).isNotEmpty();
		});
		mvc.perform(get("/api/books/" + stoner + "/readings"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.length()").value(1))
				.andExpect(jsonPath("$[0].status").value("Read"))
				.andExpect(jsonPath("$[0].yearRead").value(2026))
				.andExpect(jsonPath("$[0].grade").value(8.0));
	}

	@Test
	void newIdsAreLargerThanTheOldOnes() throws Exception {
		long maxCountry = max(countries.findAll(), country -> country.getId());
		long maxTheme = max(themes.findAll(), theme -> theme.getId());
		long maxAuthor = max(authors.findAll(), author -> author.getId());
		long maxBook = max(books.findAll(), book -> book.getId());
		long maxReading = max(readings.findAll(), reading -> reading.getId());

		mvc.perform(post("/api/reset")).andExpect(status().isNoContent());

		assertThat(min(countries.findAll(), country -> country.getId())).isGreaterThan(maxCountry);
		assertThat(min(themes.findAll(), theme -> theme.getId())).isGreaterThan(maxTheme);
		assertThat(min(authors.findAll(), author -> author.getId())).isGreaterThan(maxAuthor);
		assertThat(min(books.findAll(), book -> book.getId())).isGreaterThan(maxBook);
		assertThat(min(readings.findAll(), reading -> reading.getId())).isGreaterThan(maxReading);
	}

	@Test
	void resetCanRunRepeatedly() throws Exception {
		mvc.perform(post("/api/reset")).andExpect(status().isNoContent());
		mvc.perform(post("/api/reset")).andExpect(status().isNoContent());
		assertSeedCounts();
	}

	@Test
	void onlyPostIsAllowed() throws Exception {
		mvc.perform(get("/api/reset"))
				.andExpect(status().isMethodNotAllowed())
				.andExpect(header().string("Allow", "POST"))
				.andExpect(jsonPath("$.status").value(405));
		assertSeedCounts();
	}

	private void send(MockHttpServletRequestBuilder request, String json) throws Exception {
		mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(json))
				.andExpect(result -> assertThat(result.getResponse().getStatus()).isBetween(200, 201));
	}

	private void assertSeedCounts() {
		assertThat(countries.count()).isEqualTo(27);
		assertThat(themes.count()).isEqualTo(135);
		assertThat(authors.count()).isEqualTo(101);
		assertThat(books.count()).isEqualTo(143);
		assertThat(readings.count()).isEqualTo(143);
	}

	private List<String> titles() {
		return books.findAll().stream().map(Book::getTitle).toList();
	}

	private long bookId(String title) {
		return books.findAll().stream().filter(book -> book.getTitle().equals(title)).findFirst().orElseThrow()
				.getId();
	}

	private static <T> long max(List<T> items, ToLongFunction<T> id) {
		return items.stream().mapToLong(id).max().orElseThrow();
	}

	private static <T> long min(List<T> items, ToLongFunction<T> id) {
		return items.stream().mapToLong(id).min().orElseThrow();
	}

}
