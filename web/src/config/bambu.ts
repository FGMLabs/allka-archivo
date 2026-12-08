/**
 * Bambu, allka's second character, waits next to the doll as a locked silhouette until the owner releases him (the day
 * video 3 comes out). The switch is the BAMBU value of the project's environment in Vercel: "on" releases him. It is
 * read when the site is built, so the change shows after the next deployment.
 *
 * Bambu's 3D model is not in this public repository until that day.
 */
export function bambuReleased(): boolean {
  return process.env.BAMBU === "on";
}
