# Folder Audit: `lodale-web/`

## 1. Purpose & Relationship to Other Folders

- **`lodale-web/`**: Leftover directory from the pre-rebuild JavaScript frontend (whose code was moved to `legacy/web/`). After merging `origin/Landlord/Tenant-Dashboard`, `lodale-web/` contains **two identical copies** of 18 binary 3D model/texture files (`public/3d/` and `src/assets/3d/`) totaling **~147.8 MB** (~73.9 MB per copy), plus 3 untracked leftover upload files in `lodale-web/uploads/` (~2.05 MB).
- **Relationship to active workspaces (`web/`, `backend/`, `shared/`):** **Not** in `package.json` workspaces. Nothing in `web/`, `backend/`, or `shared/` imports or references any file in `lodale-web/`.

---

## 2. File-by-File Inventory (`39` non-`node_modules`, non-`dist` files)

| Path | Size (bytes) | What it does | Key exports | Used by | Status |
|---|---|---|---|---|---|
| `lodale-web/public/3d/Assets/pngwing.com.png` | 1,321,143 | Cloud PNG texture for old 3D hero scene | — | None | Legacy |
| `lodale-web/public/3d/Assets/pngwing.com (1).png` | 173,024 | Cloud PNG texture for old 3D hero scene | — | None | Legacy |
| `lodale-web/public/3d/Assets/pngwing.com (2).png` | 497,760 | Cloud PNG texture for old 3D hero scene | — | None | Legacy |
| `lodale-web/public/3d/Assets/pngwing.com (3).png` | 607,902 | Cloud PNG texture for old 3D hero scene | — | None | Legacy |
| `lodale-web/public/3d/Binoculars model/Binoculars.glb` | 294,820 | 3D Binoculars GLB model for old hero scene | — | None | Legacy |
| `lodale-web/public/3d/Binoculars model/Textures/Main_Base_color.png` | 4,509,664 | PBR base color texture for Binoculars model | — | None | Legacy |
| `lodale-web/public/3d/Binoculars model/Textures/Main_Height.png` | 25,415 | PBR height map for Binoculars model | — | None | Legacy |
| `lodale-web/public/3d/Binoculars model/Textures/Main_Metallic.png` | 38,831 | PBR metallic map for Binoculars model | — | None | Legacy |
| `lodale-web/public/3d/Binoculars model/Textures/Main_Mixed_AO.png` | 2,809,732 | PBR ambient occlusion map for Binoculars model | — | None | Legacy |
| `lodale-web/public/3d/Binoculars model/Textures/Main_Normal_DirectX.png` | 22,148,616 | PBR normal map for Binoculars model | — | None | Legacy |
| `lodale-web/public/3d/Binoculars model/Textures/Main_Roughness.png` | 7,777,347 | PBR roughness map for Binoculars model | — | None | Legacy |
| `lodale-web/public/3d/Stand/Stand.glb` | 2,112 | 3D Stand GLB model for old hero scene | — | None | Legacy |
| `lodale-web/public/3d/Stand/Textures/Material_Base_color.png` | 10,811,428 | PBR base color texture for Stand model | — | None | Legacy |
| `lodale-web/public/3d/Stand/Textures/Material_Height.png` | 1,466,213 | PBR height map for Stand model | — | None | Legacy |
| `lodale-web/public/3d/Stand/Textures/Material_Metallic.png` | 16,411 | PBR metallic map for Stand model | — | None | Legacy |
| `lodale-web/public/3d/Stand/Textures/Material_Mixed_AO.png` | 35,759 | PBR ambient occlusion map for Stand model | — | None | Legacy |
| `lodale-web/public/3d/Stand/Textures/Material_Normal_DirectX.png` | 17,982,330 | PBR normal map for Stand model | — | None | Legacy |
| `lodale-web/public/3d/Stand/Textures/Material_Roughness.png` | 4,737,407 | PBR roughness map for Stand model | — | None | Legacy |
| `lodale-web/src/assets/3d/Assets/pngwing.com.png` | 1,321,143 | Identical copy of `public/3d/Assets/pngwing.com.png` | — | None | Duplicate (`lodale-web/public/3d/Assets/pngwing.com.png`) |
| `lodale-web/src/assets/3d/Assets/pngwing.com (1).png` | 173,024 | Identical copy of `public/3d/Assets/pngwing.com (1).png` | — | None | Duplicate (`lodale-web/public/3d/Assets/pngwing.com (1).png`) |
| `lodale-web/src/assets/3d/Assets/pngwing.com (2).png` | 497,760 | Identical copy of `public/3d/Assets/pngwing.com (2).png` | — | None | Duplicate (`lodale-web/public/3d/Assets/pngwing.com (2).png`) |
| `lodale-web/src/assets/3d/Assets/pngwing.com (3).png` | 607,902 | Identical copy of `public/3d/Assets/pngwing.com (3).png` | — | None | Duplicate (`lodale-web/public/3d/Assets/pngwing.com (3).png`) |
| `lodale-web/src/assets/3d/Binoculars model/Binoculars.glb` | 294,820 | Identical copy of `public/3d/Binoculars model/Binoculars.glb` | — | None | Duplicate (`lodale-web/public/3d/Binoculars model/Binoculars.glb`) |
| `lodale-web/src/assets/3d/Binoculars model/Textures/Main_Base_color.png` | 4,509,664 | Identical copy of `public/3d/.../Main_Base_color.png` | — | None | Duplicate (`lodale-web/public/3d/Binoculars model/Textures/Main_Base_color.png`) |
| `lodale-web/src/assets/3d/Binoculars model/Textures/Main_Height.png` | 25,415 | Identical copy of `public/3d/.../Main_Height.png` | — | None | Duplicate (`lodale-web/public/3d/Binoculars model/Textures/Main_Height.png`) |
| `lodale-web/src/assets/3d/Binoculars model/Textures/Main_Metallic.png` | 38,831 | Identical copy of `public/3d/.../Main_Metallic.png` | — | None | Duplicate (`lodale-web/public/3d/Binoculars model/Textures/Main_Metallic.png`) |
| `lodale-web/src/assets/3d/Binoculars model/Textures/Main_Mixed_AO.png` | 2,809,732 | Identical copy of `public/3d/.../Main_Mixed_AO.png` | — | None | Duplicate (`lodale-web/public/3d/Binoculars model/Textures/Main_Mixed_AO.png`) |
| `lodale-web/src/assets/3d/Binoculars model/Textures/Main_Normal_DirectX.png` | 22,148,616 | Identical copy of `public/3d/.../Main_Normal_DirectX.png` | — | None | Duplicate (`lodale-web/public/3d/Binoculars model/Textures/Main_Normal_DirectX.png`) |
| `lodale-web/src/assets/3d/Binoculars model/Textures/Main_Roughness.png` | 7,777,347 | Identical copy of `public/3d/.../Main_Roughness.png` | — | None | Duplicate (`lodale-web/public/3d/Binoculars model/Textures/Main_Roughness.png`) |
| `lodale-web/src/assets/3d/Stand/Stand.glb` | 2,112 | Identical copy of `public/3d/Stand/Stand.glb` | — | None | Duplicate (`lodale-web/public/3d/Stand/Stand.glb`) |
| `lodale-web/src/assets/3d/Stand/Textures/Material_Base_color.png` | 10,811,428 | Identical copy of `public/3d/.../Material_Base_color.png` | — | None | Duplicate (`lodale-web/public/3d/Stand/Textures/Material_Base_color.png`) |
| `lodale-web/src/assets/3d/Stand/Textures/Material_Height.png` | 1,466,213 | Identical copy of `public/3d/.../Material_Height.png` | — | None | Duplicate (`lodale-web/public/3d/Stand/Textures/Material_Height.png`) |
| `lodale-web/src/assets/3d/Stand/Textures/Material_Metallic.png` | 16,411 | Identical copy of `public/3d/.../Material_Metallic.png` | — | None | Duplicate (`lodale-web/public/3d/Stand/Textures/Material_Metallic.png`) |
| `lodale-web/src/assets/3d/Stand/Textures/Material_Mixed_AO.png` | 35,759 | Identical copy of `public/3d/.../Material_Mixed_AO.png` | — | None | Duplicate (`lodale-web/public/3d/Stand/Textures/Material_Mixed_AO.png`) |
| `lodale-web/src/assets/3d/Stand/Textures/Material_Normal_DirectX.png` | 17,982,330 | Identical copy of `public/3d/.../Material_Normal_DirectX.png` | — | None | Duplicate (`lodale-web/public/3d/Stand/Textures/Material_Normal_DirectX.png`) |
| `lodale-web/src/assets/3d/Stand/Textures/Material_Roughness.png` | 4,737,407 | Identical copy of `public/3d/.../Material_Roughness.png` | — | None | Duplicate (`lodale-web/public/3d/Stand/Textures/Material_Roughness.png`) |
| `lodale-web/uploads/avatar-70edc57d-6de9-4e18-a1c4-1f92d8d6e946.jpg` | 22 | Untracked leftover dev upload stub | — | None | Unused |
| `lodale-web/uploads/avatar-9af536eb-d495-4eb7-a6ce-245c3f3af5c2.jpg` | 2,150,071 | Untracked leftover dev avatar upload | — | None | Unused |
| `lodale-web/uploads/avatar-dd44b692-6753-49fb-834c-e500da6e3190.jpg` | 22 | Untracked leftover dev upload stub | — | None | Unused |

