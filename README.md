<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/mark-dark.svg">
    <img src="logo/mark-light.svg" width="128" height="128" alt="Egatari logo: the hiragana え (e, picture) in Japanese corner brackets, its first stroke drawn as a sun">
  </picture>
</p>

# Egatari specification

Egatari (絵語り, "narrating with pictures") is a file format that bundles slides, script, audio and a book into a single HTML file. The file plays offline, narrating itself, and carries its own source so it can be reopened, edited one step at a time, and saved again.

| File | Content |
|---|---|
| [egatari-1.0.md](egatari-1.0.md) | The format: what a document is and how it is stored in one file (1.1) |
| [egatari-player-1.0.md](egatari-player-1.0.md) | Players: display modes, layouts, playback, links, learner data, tracking, embedding (1.1, versioned separately) |
| [CHANGES.md](CHANGES.md) | Releases (`v1.0.0` and later), earlier dated drafts (`wd-YYYY-MM-DD`) and what changed in each |
| [schema/](schema/) | JSON Schemas (draft 2020-12) for the index, audio records, metadata and `deck-meta` |
| [bindings/scorm12.md](bindings/scorm12.md) | Packaging an Egatari file as a SCORM 1.2 package |
| [extensions.md](extensions.md) | Registry of extension names (platform-specific data, §9A) |
| [fixtures/](fixtures/) | Conformance fixtures and test vectors |

The format is named separately from its reference implementation, [Egatari Studio](https://github.com/egatari/egatari-studio) (authoring and quality check, at [studio.egatari.org](https://studio.egatari.org/)), which bundles Egatari Player in the files it writes. The name is written *Egatari* (絵語り). Files use the extension `.ega.html`.

The published text is served at <https://egatari.org/> from the [egatari/egatari.org](https://github.com/egatari/egatari.org) repository (since 2026-11-13), which builds it from a pinned tag of this repository. Every URL stays as it was, except the front page of the specification, which is now at <https://egatari.org/spec/>.

Status: **Egatari 1.1** and **Egatari Player 1.1**, released on 2026-12-30 (tag `v1.1.0`). 1.0 was frozen on 2026-12-20 (tag `v1.0.0`); 1.1 only adds to it, and the files keep their 1.0 names so that links keep working. Extensions and the SCORM 1.2 binding keep their own status (drafts). Feedback is welcome in [Issues](https://github.com/egatari/egatari-spec/issues).

To cite the specification, use [CITATION.cff](CITATION.cff) or the DOI [10.5281/zenodo.25544089](https://doi.org/10.5281/zenodo.25544089), which always leads to the latest archived version.

Check the schemas against the fixtures with `npm ci && npm test`.

 The specification text is licensed under [CC BY 4.0](LICENSE.md); schemas and fixtures under the repository's MIT license.

The logo files are in [logo/](logo/). They are not covered by the CC BY or MIT licenses: you may use them unmodified to refer to Egatari or to software that reads or writes Egatari files.
