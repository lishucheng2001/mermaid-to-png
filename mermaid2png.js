#!/usr/bin/env node
/**
 * mermaid2png.js — 将 Mermaid 流程图直接转换为 PNG
 *
 * 依赖（全局安装一次即可）：
 *   npm install -g @mermaid-js/mermaid-cli
 *
 * 用法：
 *   node mermaid2png.js input.mmd -o output.png -m 5
 *   node mermaid2png.js input.mmd -o output.png -w 2560
 *
 * 分辨率说明：
 *   -m/--multiplier N  以 2560px 为基准的倍率（N×2K）。例如 -m 5 = 12800px 宽
 *   -w/--width W       直接指定输出宽度（px），高度按比例自适应
 *   默认：-m 5（12800px 宽，适合 PPT 高清展示）
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

// ── 参数解析 ──
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { input: null, output: null, multiplier: 5, width: null };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--output' || args[i] === '-o') {
      opts.output = args[++i];
    } else if (args[i] === '--multiplier' || args[i] === '-m') {
      opts.multiplier = parseFloat(args[++i]) || 1;
    } else if (args[i] === '--width' || args[i] === '-w') {
      opts.width = parseInt(args[++i], 10) || null;
    } else if (!args[i].startsWith('-')) {
      opts.input = args[i];
    }
  }

  if (!opts.input) {
    console.error('用法: node mermaid2png.js <input.mmd> -o <output.png> [-m 倍率] [-w 像素宽]');
    process.exit(1);
  }

  if (!opts.output) {
    opts.output = opts.input.replace(/\.mmd$/i, '') + '.png';
  }

  return opts;
}

// ── 检查全局依赖 ──
function checkDeps() {
  try {
    execSync('mmdc --version 2>nul', { stdio: 'pipe', encoding: 'utf-8', shell: true });
    console.log('[✓] mmdc 已就绪');
    return true;
  } catch {
    console.log('[!] mmdc 未安装，正在安装...');
    try {
      execSync('npm install -g @mermaid-js/mermaid-cli', { stdio: 'inherit', shell: true });
      console.log('[✓] 安装完成');
      return true;
    } catch (e) {
      console.error('[✗] 安装失败:', e.message);
      return false;
    }
  }
}

// ── 找全局 Puppeteer ──
function findPuppeteer() {
  const globalDir = path.resolve(execSync('npm root -g', { encoding: 'utf-8', shell: true }).trim());
  const pkgDir = path.join(globalDir, '@mermaid-js', 'mermaid-cli', 'node_modules');
  const candidates = [
    path.join(pkgDir, 'puppeteer'),
    path.join(globalDir, 'puppeteer'),
    path.join(globalDir, '@mermaid-js', 'mermaid-cli', 'node_modules', 'puppeteer-core'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'package.json'))) return c;
  }
  return null;
}

// ── 主流程 ──
async function main() {
  const opts = parseArgs();
  const absInput = path.resolve(opts.input);
  const absOutput = path.resolve(opts.output);

  if (!fs.existsSync(absInput)) {
    console.error(`[✗] 输入文件不存在: ${absInput}`);
    process.exit(1);
  }

  // 1. 检查依赖
  if (!checkDeps()) process.exit(1);

  // 2. 创建临时目录
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm2png-'));
  const svgFile = path.join(tmpDir, 'diagram.svg');

  console.log(`[1/4] 渲染 SVG...`);
  try {
    execSync(`mmdc -i "${absInput}" -o "${svgFile}" -b white`, {
      stdio: 'pipe', encoding: 'utf-8', shell: true, timeout: 60000,
    });
  } catch (e) {
    console.error(`[✗] SVG 渲染失败:`, e.stderr || e.message);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exit(1);
  }

  // 3. 修正 SVG：移除 max-width 约束
  let svgContent = fs.readFileSync(svgFile, 'utf-8');
  svgContent = svgContent.replace(/\bmax-width\s*:\s*\d+\.?\d*px/gi, 'max-width: none');
  const fixedSvgPath = path.join(tmpDir, 'diagram_fixed.svg');
  fs.writeFileSync(fixedSvgPath, svgContent);

  // 4. 加载 SVG 获取 viewBox
  const puppeteerPath = findPuppeteer();
  if (!puppeteerPath) {
    console.error('[✗] 找不到 Puppeteer');
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exit(1);
  }

  const puppeteer = require(puppeteerPath);
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  const htmlContent = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff;}</style></head>
<body>${svgContent}</body></html>`;
  const htmlFile = path.join(tmpDir, 'render.html');
  fs.writeFileSync(htmlFile, htmlContent);

  const fileUrl = 'file:///' + htmlFile.replace(/\\/g, '/');
  await page.goto(fileUrl, { waitUntil: 'networkidle0' });

  const svgBox = await page.evaluate(() => {
    const svg = document.querySelector('svg');
    if (!svg) return null;
    const vb = svg.getAttribute('viewBox');
    if (vb) {
      const parts = vb.split(/[\s,]+/).map(Number);
      return { w: parts[2], h: parts[3] };
    }
    return { w: svg.clientWidth || 800, h: svg.clientHeight || 600 };
  });

  if (!svgBox) {
    console.error('[✗] 无法读取 SVG viewBox');
    await browser.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exit(1);
  }

  // 计算目标尺寸（默认 5×2K = 12800px，适合 PPT 高清展示）
  const baseWidth = 2560; // 2K 基准宽度
  const targetW = opts.width || Math.round(baseWidth * opts.multiplier);
  const targetH = Math.round(targetW * svgBox.h / svgBox.w);

  console.log(`[2/4] SVG 视口: ${svgBox.w}×${svgBox.h}`);
  console.log(`[3/4] 目标分辨率: ${targetW}×${targetH} (${(targetW*targetH/1e6).toFixed(0)}MP)`);

  await page.setViewport({ width: targetW, height: targetH, deviceScaleFactor: 1 });

  await page.evaluate((w, h) => {
    const svg = document.querySelector('svg');
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    svg.style.width = w + 'px';
    svg.style.height = h + 'px';
    svg.style.maxWidth = 'none';
  }, targetW, targetH);

  // 等待渲染完成
  await new Promise(r => setTimeout(r, 800));

  await page.screenshot({
    path: absOutput,
    type: 'png',
    clip: { x: 0, y: 0, width: targetW, height: targetH }
  });

  await browser.close();

  // 6. 清理
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const fileSize = (fs.statSync(absOutput).size / 1024).toFixed(0);
  console.log(`[4/4] ✓ 输出: ${absOutput} (${fileSize}KB)`);
}

main().catch(e => {
  console.error('[✗] 错误:', e.message);
  process.exit(1);
});
