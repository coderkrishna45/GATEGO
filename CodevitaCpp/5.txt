#include <algorithm>
#include <cmath>
#include <iostream>
#include <string>
#include <vector>
using namespace std;

bool hasChar(const string& s, char ch) {
    for (int i = 0; i < (int)s.size(); i++) {
        if (s[i] == ch) return true;
    }
    return false;
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int r,c;
    if (!(cin>>r>>c)) return 0;

    vector<vector<char>> g(r,vector<char>(c));
    for (int i = 0; i < r; i++) {
        for (int j = 0; j < c; j++) {
            string tok;
            cin >> tok;
            if (tok.size()!=1 || !(('A'<=tok[0]&&tok[0]<='Z')||('a'<=tok[0]&&tok[0]<='z'))) {
                cout << -1;
                return 0;
            }
            g[i][j]=tok[0];
        }
    }

    int k;
    cin >> k;

    const string m1 = "AHIMOTUVWXYovwxbdpq";
    const string m2="BCDEHIOXoxPbdqMWp";
    const string m3 = "HIMOXWoxbdpq";

    int nRows = (k == 1)? r : 2*r;
    int nCols = 2 * c;
    vector<vector<long double>> mat(nRows, vector<long double>(nCols, 0.0L));

    for (int i = 0; i < r; i++) {
        for (int j = 0; j < c; j++) {
            char ch = g[i][j];
            int rCol = nCols - 1 - j;

            mat[i][rCol] = hasChar(m1,ch) ? 0.0L : 1.0L;

            if (k >= 2) {
                int dRow = nRows - 1 - i;
                mat[dRow][j]=hasChar(m2,ch)?0.0L:1.0L;
                mat[dRow][rCol] = hasChar(m3,ch) ? 0.0L : 1.0L;
            }
        }
    }

    int rk = 0;
    for (int col = 0; col < nCols && rk < nRows; col++) {
        int piv = rk;
        for (int i = rk + 1; i < nRows; i++) {
            if (fabsl(mat[i][col]) > fabsl(mat[piv][col])) piv=i;
        }

        if (fabsl(mat[piv][col]) < 1e-12L) continue;
        swap(mat[piv], mat[rk]);

        for (int i = rk + 1; i < nRows; i++) {
            long double f = mat[i][col] / mat[rk][col];
            for (int j = col + 1; j < nCols; j++) {
                mat[i][j]-=f*mat[rk][j];
            }
        }
        rk++;
    }

    cout << rk;
    return 0;
}