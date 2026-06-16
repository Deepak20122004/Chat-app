export const getStoredUser = () => {
  const stored = localStorage.getItem("user");

  if (!stored || stored === "undefined" || stored === "null") {
    localStorage.removeItem("user");
    return null;
  }

  try {
    return JSON.parse(stored);
  } catch {
    localStorage.removeItem("user");
    return null;
  }
};
