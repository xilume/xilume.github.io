/* Long pages of the debug tools: on a phone every part marked data-fold is a row that opens on a tap. Its heading moves into
   the row; on a wider screen, and for a visitor without this script, everything stands open in its place.
   A link to a part, or to anything inside it, opens it. Which parts are open is kept with this visit of the page. */
(() => {
  const parts = [...document.querySelectorAll("[data-fold]")], phone = window.matchMedia("(max-width: 700px)");
  if (!parts.length) return;
  const boxes = new Map();          /* part: { details, place }, only while it is folded */
  const keep = () => history.replaceState({ ...history.state, open: parts.flatMap((part, i) => (boxes.get(part)?.details.open ? [i] : [])) }, "");

  const fold = () => {
    const open = history.state?.open || [];
    parts.forEach((part, i) => {
      const box = boxes.get(part);
      if (phone.matches === !!box) return;
      part.classList.toggle("is-fold", phone.matches);
      if (box) {
        box.place.replaceWith(box.details.querySelector("h2"));
        box.details.firstElementChild.remove();
        box.details.replaceWith(...box.details.childNodes);
        boxes.delete(part);
        return;
      }
      const heading = part.querySelector("h2"), place = document.createComment(""), row = document.createElement("summary"), details = document.createElement("details");
      heading.replaceWith(place);
      row.append(heading);
      details.append(row, ...part.childNodes);
      details.open = open.includes(i);
      details.addEventListener("toggle", (event) => { if (event.target === details) keep(); });
      part.append(details);
      boxes.set(part, { details, place });
    });
  };

  const reach = (hash) => {
    const target = hash.length > 1 && document.getElementById(hash.slice(1)), box = target && boxes.get(target.closest("[data-fold]"));
    if (!box) return;
    box.details.open = true;
    target.scrollIntoView();
  };

  fold();
  reach(location.hash);          /* the browser went there before the parts above were folded */
  if (phone.addEventListener) phone.addEventListener("change", fold); else phone.addListener(fold);          /* Safari 13 */
  window.addEventListener("hashchange", () => reach(location.hash));
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link && link.hash === location.hash) reach(link.hash);          /* the same address again: no hashchange */
  });
  window.addEventListener("beforeprint", () => boxes.forEach((box) => { box.details.open = true; }));
})();
