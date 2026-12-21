# A/B · base b9edb66 × B01–M01 (same machine, same session, alternated)

`node scripts/bench/run-bench.mjs --scenarios staff-8,staff-max --runs 2`, Intel UHD (ANGLE D3D11), tier auto (settled on low), 1600×1000.

| round | side | scenario | FPS avg | FPS min | p95 ms | p99 ms | script ms/s | style ms/s |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | base | staff-8 | 41.4 | 10 | 50 | 100 | 170.7 | 132.6 |
| 1 | base | staff-max | 32.7 | 8.6 | 83.3 | 166.6 | 146.2 | 194.6 |
| 1 | current | staff-8 | 36.8 | 8.6 | 66.7 | 116.7 | 159.1 | 133.2 |
| 1 | current | staff-max | 31.5 | 6.7 | 100 | 149.9 | 145.3 | 188.1 |
| 2 | base | staff-8 | 44.6 | 8.6 | 66.6 | 83.4 | 162.0 | 126.2 |
| 2 | base | staff-max | 30.7 | 10 | 83.3 | 100 | 150.5 | 188.1 |
| 2 | current | staff-8 | 40.4 | 8.6 | 50.1 | 100 | 168.0 | 135.8 |
| 2 | current | staff-max | 25.2 | 6.7 | 133.4 | 166.7 | 144.8 | 192.6 |

Base folder was a temporary worktree; its JSON was not kept (values transcribed above from the run log).
