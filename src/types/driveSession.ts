import type { DriveConnectionRecord } from '../api/rekfyApi';
import type { DriveFolder } from '../drive';

export interface DriveSessionContext {
  readonly accessToken: string;
  readonly rootFolder: DriveFolder;
  readonly unassignedFolder: DriveFolder;
  readonly connection: DriveConnectionRecord | null;
}
