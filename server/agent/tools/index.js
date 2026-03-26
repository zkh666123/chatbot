function shouldUseTimeTool(prompt) {
  return /(time|date|clock|now|几点|时间|日期|今天)/i.test(prompt);
}

function extractExpression(prompt) {
  const match = prompt.match(/([0-9+\-*/().%\s]{3,})/);

  if (!match) {
    return null;
  }

  const expression = match[1].trim();

  if (!/[+\-*/%]/.test(expression)) {
    return null;
  }

  return expression;
}

function evaluateExpression(expression) {
  if (!/^[0-9+\-*/().%\s]+$/.test(expression)) {
    throw new Error("The expression contains unsupported characters.");
  }

  const result = Function(`"use strict"; return (${expression});`)();

  if (typeof result !== "number" || Number.isNaN(result)) {
    throw new Error("The expression could not be evaluated.");
  }

  return result;
}

async function getCurrentTime() {
  const now = new Date();

  return {
    iso: now.toISOString(),
    locale: now.toLocaleString("zh-CN", {
      hour12: false,
      timeZone: "Asia/Shanghai",
    }),
    timezone: "Asia/Shanghai",
  };
}

async function calculate(expression) {
  return {
    expression,
    result: evaluateExpression(expression),
  };
}

export async function runMatchingTools(prompt) {
  const toolCalls = [];

  if (shouldUseTimeTool(prompt)) {
    toolCalls.push({
      name: "get_current_time",
      input: {},
      output: await getCurrentTime(),
      executedAt: new Date().toISOString(),
    });
  }

  const expression = extractExpression(prompt);

  if (expression) {
    toolCalls.push({
      name: "calculate_expression",
      input: { expression },
      output: await calculate(expression),
      executedAt: new Date().toISOString(),
    });
  }

  return toolCalls;
}
