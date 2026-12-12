import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import StudyMaterials from "@/components/study-materials/study-materials";
import { authOptions } from "@/lib/auth";
import { getStudyMaterialsList } from "@/lib/dashboard-queries";

export const dynamic = "force-dynamic";

export default async function MaterialsPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/login");
  }

  const materials = await getStudyMaterialsList();

  return <StudyMaterials initialMaterials={materials} />;
}
