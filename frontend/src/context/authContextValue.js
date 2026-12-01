import { createContext } from "react";

export const AuthContext = createContext(null);

export const getDashboardPathForRole = (role) => {
  switch (role) {
    case "Admin":
      return "/dashboard/admin";
    case "Editor":
      return "/dashboard/editor";
    case "Journalist":
    default:
      return "/dashboard/journalist";
  }
};
