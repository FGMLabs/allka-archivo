/**
 * Bambu, allka's second character, waits next to the doll as a locked silhouette until the owner releases him. The
 * switch is the BAMBU value of the project's environment in Vercel: "on" releases him. His model is not in this public
 * repository: it is kept in the project's environment too (BAMBU_MODEL), so the switch only works once it is there, and
 * a switch turned on early leaves him locked. Both are read when the site is built: a change shows after the next
 * deployment.
 */
export function bambuReleased(): boolean {
  return process.env.BAMBU === "on" && Boolean(process.env.BAMBU_MODEL);
}
