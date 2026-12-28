export const SUPPORTED_LANGUAGES = [
  "javascript",
  "typescript",
  "python",
  "java",
  "cpp",
  "go",
  "rust",
  "php",
  "diff",
];

export const validateBody = (validatorFn) => (req, res, next) => {
  const error = validatorFn(req.body || {});
  if (error) {
    return res.status(400).json({ status: false, message: error });
  }
  return next();
};

export const validateReviewSubmission = (body) => {
  const { code, language, type } = body;
  if (!code || !language || !type) {
    return "All fields are required";
  }
  if (typeof code !== "string" || code.trim().length === 0) {
    return "Code must be a non-empty string";
  }
  if (code.length > 100_000) {
    return "Code snippet exceeds maximum allowed size (100KB)";
  }
  if (typeof language !== "string" || !SUPPORTED_LANGUAGES.includes(language.toLowerCase())) {
    return `Unsupported language. Allowed: ${SUPPORTED_LANGUAGES.join(", ")}`;
  }
  if (!["manual", "pr"].includes(type)) {
    return "Invalid review type. Allowed: manual, pr";
  }
  return null;
};

export const validateRefactorRequest = (body) => {
  const { code, language } = body;
  if (!code || !language) {
    return "Code and language are required";
  }
  if (typeof code !== "string" || code.length > 100_000) {
    return "Code snippet exceeds maximum allowed size (100KB)";
  }
  return null;
};

export const validatePrAnalysisRequest = (body) => {
  const { prUrl } = body;
  if (!prUrl || typeof prUrl !== "string") {
    return "GitHub PR URL is required";
  }
  if (!/github\.com\/[^/]+\/[^/]+\/pull\/\d+/i.test(prUrl)) {
    return "Invalid GitHub PR URL format. Example: https://github.com/owner/repo/pull/12";
  }
  return null;
};

export const validateOrgCreate = (body) => {
  const { name, slug } = body;
  if (!name || !slug) {
    return "Both name and slug are required";
  }
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return "Slug may only contain lowercase letters, numbers, and hyphens";
  }
  return null;
};
