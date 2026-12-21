/** Where the maker and the code live. Linked in the header, the footer and on About. */
export const LINKS = {
  githubProfile: "https://github.com/AramVartanian",
  repo: "https://github.com/AramVartanian/SomewhereGood",
  /** Switch to aramvartanian.com once that domain is live. */
  personalSite: "https://aram-site.vercel.app",
  linkedin: "https://www.linkedin.com/in/aramvartanian1",
} as const;

export const MAKER = "Aram Vartanian";

/** How each of the maker's profiles is shown, so it is clear they lead to the person, not to this site. */
export const HANDLES = {
  github: "@AramVartanian",
  linkedin: "in/aramvartanian1",
  site: "aram-site.vercel.app",
} as const;

/** The repository is still private. Once it is public, set this to true and every GitHub link points at the code. */
export const IS_REPO_PUBLIC = false;

/** The GitHub link to show: the code once it is public, the profile until then. */
export const GITHUB_LINK = IS_REPO_PUBLIC ? LINKS.repo : LINKS.githubProfile;
export const GITHUB_LABEL = IS_REPO_PUBLIC ? "Somewhere Good on GitHub" : `${MAKER} on GitHub`;
