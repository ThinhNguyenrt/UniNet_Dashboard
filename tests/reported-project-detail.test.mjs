import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Run the actual dashboard component with Node's test runner (JSX is compiled
// using the same TypeScript dependency as the application).
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith('.tsx') && specifier === '../../types/community-report') {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.tsx')) return nextLoad(url, context);
    return {
      shortCircuit: true,
      format: 'module',
      source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
  },
});
const { ReportedProjectDetailView } = await import('../src/components/complaints/ReportedProjectDetailView.tsx');
hooks.deregister();

const render = (project, fallback = {}) => renderToStaticMarkup(createElement(ReportedProjectDetailView, {
  project, onPreviewImage: () => {}, ...fallback,
}));

const project = {
  id: 'project-1', title: 'UniNet Demo', description: 'Project overview',
  version: 2, status: 3, visibility: 1,
  creator: { id: 'creator-1', fullName: 'Project Creator' },
  technologies: ['React', '.NET'],
  specialization: { id: 'specialization-1', name: 'Software Engineering' },
  details: {
    description: 'Detailed overview', features: ['Messaging', 'Projects'],
    results: {
      problem: 'Fragmented collaboration', solution: 'Unified workspace',
      objectives: ['Connect students'], achievements: ['Released prototype'],
      expectedProduct: 'Web platform', expectedValue: 'Better teamwork', expectedGrowth: 'New campuses',
    },
    documents: [{ name: 'Evidence PDF', url: 'https://example.com/evidence.pdf', type: 'application/pdf', uploadedBy: { fullName: 'Evidence Author' } }],
    media: [{ name: 'Screenshot', url: 'https://example.com/screenshot.png', type: 'image/png' }],
    links: [{ label: 'Repository', url: 'https://example.com/repository' }],
  },
  recruitment: {
    status: 2, positions: [{ name: 'Developer', quantity: 2,
      technologies: ['TypeScript'], skills: ['Teamwork'], requirements: ['Requirement A', 'Requirement B'], benefits: ['Benefit A', 'Benefit B'] }],
  },
  members: [{ id: 'member-1', fullName: 'Team Member', role: 'Developer', status: 0 }],
  verification: { status: 'Failed', totalScore: 50, assessor: { fullName: 'Project Assessor' } },
};

test('hidden project detail renders a complete backend HubProject payload without throwing', () => {
  const html = render(project);
  for (const value of ['UniNet Demo', 'Đã ẩn', 'Phiên bản 2', 'Công khai', 'Đã đóng tuyển', 'Project Creator',
    'Software Engineering', 'React', 'Detailed overview', 'Messaging', 'Fragmented collaboration', 'Unified workspace',
    'Connect students', 'Released prototype', 'Web platform', 'Better teamwork', 'New campuses',
    'Evidence PDF', 'Evidence Author', 'https://example.com/evidence.pdf', 'Screenshot', 'Repository',
    'Team Member', 'Đang tham gia', 'Project Assessor', 'Không đạt']) {
    assert.ok(html.includes(value), `Missing ${value}`);
  }
  for (const value of ['Requirement A', 'Requirement B', 'Benefit A', 'Benefit B']) {
    assert.ok(html.includes(`<li>${value}</li>`));
  }
  assert.ok(!html.includes('[object Object]'));
});

test('default empty HubResults object and empty recruitment arrays render without empty result/list sections', () => {
  const html = render({ ...project, status: 1, details: { results: { objectives: [], achievements: [] }, features: [] },
    recruitment: { status: 1, positions: [{ name: 'Developer', requirements: [], benefits: [] }] }, verification: null });
  assert.ok(html.includes('Đang tuyển'));
  for (const text of ['Kết quả đạt được', 'Tính năng', 'Yêu cầu:', 'Quyền lợi:']) assert.ok(!html.includes(text));
});

test('legacy result strings and missing project payload are still supported', () => {
  assert.ok(render({ ...project, details: { results: 'Legacy project result' } }).includes('Legacy project result'));
  const html = render(null, { fallbackTitle: 'Reported project', fallbackStatus: 3, fallbackDescription: 'Saved description' });
  assert.ok(html.includes('Reported project'));
  assert.ok(html.includes('Đã ẩn'));
  assert.ok(html.includes('Saved description'));
  assert.ok(html.includes('Không có dữ liệu chi tiết dự án'));
});
