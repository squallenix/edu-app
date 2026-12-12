import { z } from "zod";
import { isSafeHttpUrl } from "@/lib/constants";

export const studyMaterialTypes = [
  "PDF",
  "Video",
  "Document",
  "Link",
] as const;

export const createStudyMaterialSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(200),

  subject: z
    .string()
    .trim()
    .min(2, "Subject must be at least 2 characters")
    .max(100),

  type: z.enum(studyMaterialTypes),

  fileUrl: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val ? val : null))
    .refine((val) => val === null || isSafeHttpUrl(val), {
      message: "fileUrl must be a valid http or https URL",
    }),
});

export const updateStudyMaterialSchema =
  createStudyMaterialSchema.partial();
