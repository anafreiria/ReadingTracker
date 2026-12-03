package br.edu.unifal.readingtracker.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.edu.unifal.readingtracker.seed.SeedData;
import br.edu.unifal.readingtracker.seed.SeedLoader;
import br.edu.unifal.readingtracker.seed.SeedSummary;

/**
 * Reset (FR-07): deletes every record and loads seed.json again, reusing {@link SeedLoader}.
 *
 * <ul>
 * <li>The seed is read before anything is deleted, so an unreadable file changes nothing (the
 * frontend store also never clears its data before a successful fetch).</li>
 * <li>Clearing and loading run in one transaction: if any step fails, the previous data stays.</li>
 * <li>The database generates new IDs, so they are larger than before the reset. The frontend never
 * relies on fixed IDs (assignment Section 7). To start again from 1, stop the application and
 * delete {@code data/}.</li>
 * </ul>
 */
@Service
public class ResetService {

	private static final Logger log = LoggerFactory.getLogger(ResetService.class);

	private final SeedLoader seedLoader;

	public ResetService(SeedLoader seedLoader) {
		this.seedLoader = seedLoader;
	}

	@Transactional
	public SeedSummary reset() {
		SeedData seed = seedLoader.read();
		seedLoader.clear();
		SeedSummary summary = seedLoader.load(seed);
		log.info("Data reset; loaded seed.json: {}", summary);
		return summary;
	}

}
