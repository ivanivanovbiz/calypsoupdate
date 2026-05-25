export const basePathByRole = (user) => {
  if (!user) return "/id";
  if (user?.role === "superadmin") return "/superadmin";
  if (user?.role === "admin")   return "/administration";
  if (user?.role === "worker")  return "/trader";
  if (user?.role === "merchant")return "/merchant";
  if (user?.role === "partner") return "/partner";
  return "/id";
};