import type { APIRoute } from "astro";
import writingData from "../../data/writing.json";
import projectsData from "../../data/projects.json";
import sites from "../../data/sites.json";
import beliefs from "../../data/beliefs.json";
import { catalog } from "../../components/shelf/catalog";

export const GET: APIRoute = () => {
  const items = [
    { group: "Page", title: "Home", subtitle: "Essays, projects, beliefs, books, career", href: "/" },
    { group: "Page", title: "Writing", subtitle: `All ${writingData.posts.length} essays and notes`, href: "/writing/" },
    { group: "Page", title: "Reading", subtitle: "Full Goodreads reading history (317 books)", href: "/reading/" },
    { group: "Page", title: "Sites I like", subtitle: `${sites.length} curated personal websites`, href: "/sites/" },
    { group: "Page", title: "Now", subtitle: "What I am working on in San Francisco", href: "/now/" },
    ...writingData.posts.map((p) => ({
      group: "Essay",
      title: p.title,
      subtitle: `${p.date} · ${p.readingMinutes} min read`,
      href: `/writing/${p.slug}/`,
      keywords: `${p.series} ${p.description}`,
    })),
    {
      group: "Project",
      title: projectsData.featured.name,
      subtitle: projectsData.featured.tagline,
      href: projectsData.featured.liveUrl,
      external: true,
      keywords: `${projectsData.featured.meta} ${projectsData.featured.description}`,
    },
    ...projectsData.primary.map((p) => ({
      group: "Project",
      title: p.name,
      subtitle: p.description,
      href: p.liveUrl ?? p.repoUrl,
      external: true,
      keywords: p.slug,
    })),
    ...projectsData.more.map((p) => ({
      group: "Project",
      title: p.name,
      subtitle: p.description,
      href: p.repoUrl,
      external: true,
      keywords: p.slug,
    })),
    ...catalog.map((b) => ({
      group: "5-Star Book",
      title: b.title,
      subtitle: `${b.author} · ${b.category}`,
      href: `/#book=${encodeURIComponent(b.id)}`,
      keywords: `${b.shortTitle} ${b.author} ${b.quote}`,
    })),
    ...sites.map((s) => ({
      group: "Site",
      title: s.name,
      subtitle: s.note,
      href: s.url,
      external: true,
      keywords: s.role,
    })),
    ...beliefs.map((b) => ({
      group: "Belief",
      title: b.statement,
      subtitle: b.detail || "Things I believe",
      href: `/#thought-${b.statement.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`,
    })),
  ];

  return new Response(JSON.stringify(items), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
