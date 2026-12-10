package br.edu.unifal.readingtracker.seed;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Loads seed.json on the first run only (FR-07): when the database is empty. Later runs keep the
 * user's changes and never load the seed again. Can be turned off with
 * {@code readingtracker.seed.enabled=false} (used by tests that need an empty database).
 *
 * <p>Runs when every bean is ready but <strong>before the web server starts</strong>
 * ({@link SmartInitializingSingleton}). A {@code CommandLineRunner} would only run after the server
 * already accepts requests: during the first seconds the API would answer with an empty library,
 * and a reset sent then would collide with the seed still being saved.
 */
@Component
@ConditionalOnProperty(name = "readingtracker.seed.enabled", havingValue = "true", matchIfMissing = true)
public class SeedRunner implements SmartInitializingSingleton {

	private static final Logger log = LoggerFactory.getLogger(SeedRunner.class);

	private final SeedLoader seedLoader;

	public SeedRunner(SeedLoader seedLoader) {
		this.seedLoader = seedLoader;
	}

	@Override
	public void afterSingletonsInstantiated() {
		if (!seedLoader.isDatabaseEmpty()) {
			log.info("Database already has data; seed.json was not loaded");
			return;
		}
		SeedSummary summary = seedLoader.load();
		log.info("Database was empty; loaded seed.json: {}", summary);
	}

}
