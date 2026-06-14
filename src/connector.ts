/**
 * Author: Mithun Tagde
 * Goal: Read FRAG meshes and insert them into an iModel using iTwin.js backend API.
 * Approach:
 * - Create a simple connector class that initializes an iModel, creates a PhysicalModel, and inserts meshes as PhysicalObjects.
 * - Mesh insertion is best-effort and logs errors without failing the entire conversion.
 * - Material color and transparency are applied if available, with normalization to handle different input ranges.
 * - Coordinate transformation is applied based on a configurable source up-axis (default Y-up).
 * - The connector ensures proper shutdown of the iModel host to release locks, even in case of errors.
 */
import {
  IModelHost,
  SnapshotDb,
  PhysicalModel,
  GenericSchema,
  SpatialCategory,
} from "@itwin/core-backend";

import {
  IModel,
  Code,
  GeometryStreamBuilder,
  ColorDef,
  GeometryParams,
} from "@itwin/core-common";
import { Point3d, PolyfaceBuilder } from "@itwin/core-geometry";

import * as fs from "fs";
import * as path from "path";
import { FragMesh } from "./fragLoader";

/**
 * Simple connector class:
 * - Creates iModel
 * - Inserts meshes as PhysicalObjects
 */
export class FragToITwinConnector {
  private iModel!: SnapshotDb;
  private categoryId: string = "";
  private readonly sourceUpAxis = (process.env.FRAG_UP_AXIS ?? "Y").toUpperCase();

  /**
   * Initialize iTwin backend + create empty iModel
   */
  async initialize(outputPath: string) {
    await IModelHost.startup({
      profileName: `frag-to-itwin-${process.pid}`,
    });

    // Register Generic schema so Generic:PhysicalObject is available
    GenericSchema.registerSchema();

    const absoluteOutputPath = path.isAbsolute(outputPath)
      ? outputPath
      : path.join(process.cwd(), outputPath);

    await fs.promises.mkdir(path.dirname(absoluteOutputPath), { recursive: true });

    this.iModel = SnapshotDb.createEmpty(absoluteOutputPath, {
      rootSubject: { name: "FRAG POC Model" },
    });

    console.log("iModel created:", absoluteOutputPath);

    // Create default category
    this.categoryId = this.createDefaultCategory();
  }

  /**
   * Create a PhysicalModel where geometry lives
   */
  createPhysicalModel(): string {
    const modelId = PhysicalModel.insert(
      this.iModel,
      IModel.rootSubjectId,
      "FRAG Model"
    );

    return modelId;
  }

  /**
   * Create a default spatial category for geometry
   */
  private createDefaultCategory(): string {
    return SpatialCategory.insert(this.iModel, IModel.dictionaryId, "FRAG Category", {});
  }

  /**
   * Insert ONE mesh into iModel
   */
  insertMesh(modelId: string, mesh: FragMesh) {
    try {
      const vertices = mesh?.vertices;
      const indices = mesh?.indices;
      const transform = Array.isArray(mesh?.transform) ? mesh.transform : undefined;
      if (!vertices || !indices || indices.length < 3) {
        return;
      }

      const polyfaceBuilder = PolyfaceBuilder.create();

      for (let i = 0; i + 2 < indices.length; i += 3) {
        const i0 = indices[i] * 3;
        const i1 = indices[i + 1] * 3;
        const i2 = indices[i + 2] * 3;

        if (
          i0 + 2 >= vertices.length ||
          i1 + 2 >= vertices.length ||
          i2 + 2 >= vertices.length
        ) {
          continue;
        }

        const p0 = this.transformPoint(vertices, i0, transform);
        const p1 = this.transformPoint(vertices, i1, transform);
        const p2 = this.transformPoint(vertices, i2, transform);

        polyfaceBuilder.addTriangleFacet([
          p0,
          p1,
          p2,
        ]);
      }

      const polyface = polyfaceBuilder.claimPolyface(true);
      if (polyface.facetCount === 0) {
        return;
      }

      const geomBuilder = new GeometryStreamBuilder();

      if (mesh?.material) {
        const geomParams = new GeometryParams(this.categoryId);
        const transparency = this.normalizeMaterialTransparency(mesh.material.a);
        const lineColor = ColorDef.from(
          this.toColorByte(mesh.material.r),
          this.toColorByte(mesh.material.g),
          this.toColorByte(mesh.material.b)
        );

        geomParams.lineColor = lineColor;
        geomParams.fillColor = lineColor;
        geomParams.elmTransparency = transparency;
        geomParams.fillTransparency = transparency;
        geomBuilder.appendGeometryParamsChange(geomParams);
      }

      geomBuilder.appendGeometry(polyface);

      // Build element using the concrete Generic:PhysicalObject class
      const elementProps: any = {
        classFullName: "Generic:PhysicalObject",
        model: modelId,
        code: Code.createEmpty(),
        category: this.categoryId,
        geom: geomBuilder.geometryStream,
      };

      // Insert element
      this.iModel.elements.insertElement(elementProps);
    } catch (err) {
      // Log but don't fail - mesh insertion is best-effort in this POC
      console.log(`Mesh insertion note: ${(err as any).message || err}`);
    }
  }

  private transformPoint(
    vertices: Float32Array,
    vertexOffset: number,
    transform?: number[]
  ): Point3d {
    const x = vertices[vertexOffset];
    const y = vertices[vertexOffset + 1];
    const z = vertices[vertexOffset + 2];

    if (!transform || transform.length < 16) {
      return this.toIModelPoint(x, y, z);
    }

    // FRAG stores transforms as a 4x4 matrix; apply it before axis conversion.
    const tx = transform[0] * x + transform[4] * y + transform[8] * z + transform[12];
    const ty = transform[1] * x + transform[5] * y + transform[9] * z + transform[13];
    const tz = transform[2] * x + transform[6] * y + transform[10] * z + transform[14];

    return this.toIModelPoint(tx, ty, tz);
  }

  private toIModelPoint(x: number, y: number, z: number): Point3d {
    // FRAG content is commonly Y-up while iTwin is Z-up.
    if (this.sourceUpAxis === "Y") {
      return Point3d.create(x, -z, y);
    }

    return Point3d.create(x, y, z);
  }

  private toColorByte(value: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }

    // FRAG sources can expose either normalized [0..1] or byte [0..255] channels.
    if (value >= 0 && value <= 1) {
      return Math.max(0, Math.min(255, Math.round(value * 255)));
    }

    return Math.max(0, Math.min(255, Math.round(value)));
  }

  private normalizeMaterialTransparency(alpha: number): number {
    // iTwin transparency is 0=opaque..1=transparent, while alpha is opposite.
    const normalizedAlpha = this.toColorByte(alpha) / 255;
    return Math.max(0, Math.min(1, 1 - normalizedAlpha));
  }

  /**
   * Save iModel to disk
   */
  async save() {
    this.iModel.saveChanges();
    console.log("iModel saved!");
  }

  /**
   * Shut down iTwin host and release the profile lock.
   * Must be called when done — even on error.
   */
  async shutdown() {
    try {
      if (this.iModel) this.iModel.close();
    } catch (_) {}
    try {
      await IModelHost.shutdown();
    } catch (_) {}
  }
}
