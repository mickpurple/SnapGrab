import { state } from "./state.js";

export function getImageOrientation(dimensions) {
  if (!dimensions) return null;
  if (Math.abs(dimensions.width - dimensions.height) <= 2) return "square";
  return dimensions.width > dimensions.height ? "landscape" : "portrait";
}

export function getFilteredImages(controls) {
  const search = controls.search.value.trim().toLowerCase();
  const orientation = controls.orientationFilter.value;
  const minWidth = Number(controls.minWidth.value) || 0;
  const minHeight = Number(controls.minHeight.value) || 0;
  const tagFilter = (controls.tagFilter?.value || "").trim().toLowerCase();
  const sortBy = controls.sortBy?.value || state.sortBy || "newest";

  let list = state.images.filter((image) => {
    const dimensions = state.dimensions.get(image.id);
    const haystack =
      `${image.customName || ""} ${image.url} ${image.pageUrl} ${image.pageTitle} ${(image.tags || []).join(" ")}`.toLowerCase();

    if (search && !haystack.includes(search)) return false;

    if (tagFilter) {
      const tags = (image.tags || []).map((t) => t.toLowerCase());
      if (!tags.some((t) => t.includes(tagFilter))) return false;
    }

    if (minWidth || minHeight || orientation !== "all") {
      if (!dimensions) {
        // Keep loading images visible until size is known, unless only tag/search applied
        if (state.loadErrors.has(image.id)) return false;
        return true;
      }
      if (minWidth && dimensions.width < minWidth) return false;
      if (minHeight && dimensions.height < minHeight) return false;
      const imageOrientation = getImageOrientation(dimensions);
      if (orientation !== "all" && imageOrientation !== orientation) return false;
    }

    return true;
  });

  list = [...list].sort((a, b) => {
    if (sortBy === "oldest") {
      return new Date(a.addedAt) - new Date(b.addedAt);
    }
    if (sortBy === "title") {
      return (a.customName || a.pageTitle || a.url).localeCompare(
        b.customName || b.pageTitle || b.url
      );
    }
    if (sortBy === "size") {
      const da = state.dimensions.get(a.id);
      const db = state.dimensions.get(b.id);
      const sa = da ? da.width * da.height : 0;
      const sb = db ? db.width * db.height : 0;
      return sb - sa;
    }
    // newest (default)
    return new Date(b.addedAt) - new Date(a.addedAt);
  });

  return list;
}

export function hasDimensionFilters(controls) {
  return (
    controls.orientationFilter.value !== "all" ||
    Boolean(Number(controls.minWidth.value)) ||
    Boolean(Number(controls.minHeight.value))
  );
}
