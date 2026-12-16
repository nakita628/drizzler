import { emitRaw } from "../emit/index.js";
import { erPng, erSvg } from "../generator/index.js";
import type { DiagramStyle } from "../generator/index.js";

/**
 * Writes the ER diagram of a Drizzle schema to `output`: a PNG for `.png`, an SVG otherwise.
 *
 * @param code - the schema's source lines, without their imports
 * @param output - the `.svg` or `.png` file to write
 * @param style - the colour scheme, light by default, and how the wires run, curved by default
 * @returns an Effect that writes the file
 */
export function drizzlerER(code: string[], output: string, style?: DiagramStyle) {
  return emitRaw(output.endsWith(".png") ? erPng(code, style) : erSvg(code, style), output);
}
