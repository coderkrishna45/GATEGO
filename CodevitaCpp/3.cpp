#include <iostream>
#include <string>
#include <vector>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int r, c;
    cin >> r >> c;

    vector<string> g(r);
    for (int i = 0; i < r; i++) cin >> g[i];

    vector<vector<int>> vlen(r, vector<int>(c, 0));
    vector<vector<int>> diff(r, vector<int>(c, 0));

    for (int i = 0; i < r; i++) {
        for (int j = 0; j < c; j++) {
            char ch = g[i][j];
            if (ch == '|' || ch == '+') {
                vlen[i][j] = (i ? vlen[i - 1][j] : 0) + 1;
            }
        }
    }

    for (int a = 0; a + 4 < r; a++) {
        for (int b = a + 4; b < r; b++) {
            int l = -1, rgt = -1;
            int need = b - a + 1;

            for (int j = 0; j <= c; j++) {
                bool ok = (j < c) && (g[a][j] == '-' || g[a][j] == '+') &&
                          (g[b][j] == '-' || g[b][j] == '+');

                if (!ok) {
                    for (int q = l + 1; q < rgt; q++) {
                        diff[a + 1][q]++;
                        diff[b][q]--;
                    }
                    l = -1;
                    rgt = -1;
                    continue;
                }

                if (g[a][j] == '+' && g[b][j] == '+' && vlen[b][j] >= need) {
                    if (l == -1) l = j;
                    rgt = j;
                }
            }
        }
    }

    int ans = 0;
    for (int j = 0; j < c; j++) {
        int cur = 0;
        for (int i = 0; i < r; i++) {
            cur += diff[i][j];
            if (cur > 0 && g[i][j] == 'O') ans++;
        }
    }

    cout << ans;
    return 0;
}