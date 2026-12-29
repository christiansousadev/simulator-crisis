# Benchmark — gpu, tier low, 1600×1000, 3 runs (median), warm-up 8s, sample 8s

Renderer: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A68) Direct3D11 vs_5_0 ps_5_0, D3D11)`

| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | walker Hz | anim ms | deferred frames | script ms/s | style ms/s | layout ms/s | title ms | office ms | tier |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| staff-8 | 24.3 | 6.7 | 33.3 | 100 | 133.3 | 37.8 | 10416 | 18 | 6.1 | 2.8 | 4.3 | 194 | 151.4 | 166.9 | 31.8 | 1237 | 1424 | low |
| staff-max | 20.9 | 5 | 33.4 | 100.1 | 150 | 40.1 | 14955 | 50 | 2 | 1.4 | 4.8 | 168 | 146.9 | 166.7 | 27.2 | 1282 | 2059 | low |
| support-desk-5x | 37.2 | 8.6 | 16.7 | 66.6 | 83.4 | 51 | 9714 | 13 | 12.6 | 12.6 | 3.1 | 191 | 150.7 | 134.2 | 26 | 1125 | 1397 | low |
