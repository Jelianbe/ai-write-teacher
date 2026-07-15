import { runAllRules } from "./runner.js";
import { terminal, markdown } from "./reporter.js";

async function main() {
  console.log("\n🔍 正在运行架构健康体检...\n");

  const report = await runAllRules();

  // Terminal output
  terminal(report);

  // Generate Markdown
  const mdPath = markdown(report);
  console.log(`📄 报告已写入: ${mdPath}\n`);
}

main().catch(err => {
  console.error("体检运行失败:", err);
  process.exit(1);
});
