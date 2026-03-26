const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 3001),
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || "",
  deepseekApiUrl:
    process.env.DEEPSEEK_API_URL ||
    "https://api.deepseek.com/v1/chat/completions",
  deepseekModel: process.env.DEEPSEEK_MODEL || "deepseek-chat",
};

export function isMockMode() {
  return !env.deepseekApiKey;
}

export default env;
