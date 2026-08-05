/**
 * Author: Mithun Tagde
 * Goal: Load FRAG meshes and extract geometry + material info for insertion into iModel.
 * Approach:
 * - Use @thatopen/fragments to read .frag file and extract mesh primitives.
 * - For each mesh, extract vertex positions, indices, and optional transform.
 * - If sample/material mapping exists, extract RGBA color for use in iModel.
 * - Return an array of FragMesh objects containing all necessary info for iModel insertion.
 * - This module is focused solely on loading and parsing the FRAG file, without any iModel logic.
 */

import * as fs from "fs";
import * as OBC from "@thatopen/fragments";

/**
 * Mesh payload extracted from .frag.
 * Includes material color/alpha when a sample/material mapping exists.
 */
export interface FragMesh {
  vertices: Float32Array;
  indices: Uint32Array;
  transform?: number[];
  sampleId?: number;
  // FRAG category (e.g. IFCWALL) -> drives the dynamic EC class of the element.
  category?: string;
  // Stable source identifier (GUID or localId) -> stored for provenance.
  sourceId?: string;
  material?: {
    r: number;
    g: number;
    b: number;
    a: number;
  };
}

/**
 * Load .frag file and extract transformed mesh primitives plus material RGBA.
 */
export async function loadFrag(filePath: string): Promise<FragMesh[]> {
  // Read binary file
  const buffer = await fs.promises.readFile(filePath);
  const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  // Current @thatopen/fragments backend API is SingleThreadedFragmentsModel.
  const model = new OBC.SingleThreadedFragmentsModel("source", bytes, false);
  const meshes: FragMesh[] = [];

  const [samples, materials] = await Promise.all([
    model.getSamples(),
    model.getMaterials(),
  ]);

  const itemIds = model.getItemsWithGeometry();
  const meshGroups = model.getItemsGeometry(itemIds);

  // Per-item category (for dynamic EC class) and GUID (for provenance).
  const categoryByItem = buildCategoryMap(model);
  const guids = model.getGuidsByLocalIds(itemIds);

  for (let g = 0; g < meshGroups.length; g++) {
    const localId = itemIds[g];
    const category = categoryByItem.get(localId);
    const sourceId = guids[g] ?? String(localId);

    for (const mesh of meshGroups[g]) {
      if (!mesh.positions || !mesh.indices) continue;

      const sampleId = mesh.sampleId;
      // sampleId -> sample.material -> RawMaterial(r,g,b,a)
      const sample = sampleId !== undefined ? samples.get(sampleId) : undefined;
      const material = sample ? materials.get(sample.material) : undefined;

      meshes.push({
        vertices:
          mesh.positions instanceof Float32Array
            ? mesh.positions
            : new Float32Array(mesh.positions),
        indices: new Uint32Array(mesh.indices),
        transform: mesh.transform?.elements
          ? Array.from(mesh.transform.elements)
          : undefined,
        sampleId,
        category,
        sourceId,
        material: material
          ? {
              r: material.r,
              g: material.g,
              b: material.b,
              a: material.a,
            }
          : undefined,
      });
    }
  }

  model.dispose();
  console.log(`Loaded ${meshes.length} meshes from FRAG`);

  return meshes;
}

/**
 * Build a localId -> category-name map by matching every model category exactly.
 */
function buildCategoryMap(
  model: OBC.SingleThreadedFragmentsModel
): Map<number, string> {
  const map = new Map<number, string>();
  const categories = model.getCategories();
  if (categories.length === 0) return map;

  const patterns = categories.map((name) => new RegExp(`^${escapeRegExp(name)}$`));
  const itemsByCategory = model.getItemsOfCategories(patterns);

  for (const [category, localIds] of Object.entries(itemsByCategory)) {
    for (const localId of localIds) {
      map.set(localId, category);
    }
  }

  return map;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
