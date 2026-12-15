/** Leaves the page: for addresses the server answers, not the router. */
export function goTo(url: string): void {
  window.location.assign(url)
}
