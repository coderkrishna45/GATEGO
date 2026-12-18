#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;

struct Diff {
    int out = 0, in = 0;
};

int main() {

    int n, p, m;
    cin >> n >> p >> m;

    vector<vector<Diff>> adj(n + 1, vector<Diff>(m - 1));

    for (int i = 0; i < p; i++) {
        int prev = 0;
        for (int t = 0; t < m; t++) {
            int cur;
            cin >> cur;
            if (cur == 0) continue;

            if (prev && prev != cur) {
                adj[prev][t - 1].out++;
                adj[cur][t - 1].in++;
            }
            prev = cur;
        }
    }

    int ans = 0;
    for (int x = 1; x <= n; x++) {
        int cur = 0, mx = 0;
        for (auto& d : adj[x]) {
            cur += d.out;
            mx = max(mx, cur);
            cur -= d.in;
        }
        ans += mx;
    }

    cout << ans << '\n';
    return 0;
}