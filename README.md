outer-rail-lab

外扶手放样场景：吊索一条三次贝塞尔（拉弯点 `(0,0) (0,4) (6,4) (6,0)`，拱顶 `(3,3)`），扶手处处离索 `0.5` 并在外侧。
安装点 `(-0.5000, 0.0000)`、`(3.0000, 3.5000)`、`(6.5000, 0.0000)`；内侧 `(0.5000,0) (3.0000,2.5000) (5.5000,0)` 只作对照。

```bash
npm test                      # 仓库原有测试 + src/test/OuterRail.spec.ts
npm run test:outer-rail       # 零依赖 node:test 不变量
npm run outer-rail:scene      # 重新生成 SVG / PNG / HTML / JSON / 读数单
```

细节见 [outer-rail/README.md](./outer-rail/README.md)。
