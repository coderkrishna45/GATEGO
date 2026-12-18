#include <algorithm>
#include <climits>
#include <iostream>
#include <string>
#include <vector>

using namespace std;

struct Car {
    int rank, arr, id, len, exp;
    bool done = false;
};

struct Slot {
    int ch, s, e;
};

int rankOf(char c) {
    const string order = "AFPVN";
    for (int i = 0; i < (int)order.size(); i++) {
        if (order[i] == c) return i;
    }
    return (int)order.size();
}

int main() {
    int m, k;
    if (!(cin >> m >> k)) return 0;

    vector<Car> cars;
    vector<Slot> slots;
    int bestWait = 0;
    int maxT = 0;

    for (int i = 0; i < m; i++) {
        int id, arr, len, waitLimit, ch, st;
        char kind;
        cin >> id >> kind >> arr >> len >> waitLimit >> ch >> st;

        if (ch == -1) {
            int exp = arr + waitLimit;
            cars.push_back({rankOf(kind), arr, id, len, exp, false});
            if (exp > maxT) maxT = exp;
        } else {
            slots.push_back({ch, st, st + len});
            if (st - arr > bestWait) bestWait = st - arr;
        }
    }

    sort(cars.begin(), cars.end(), [](const Car& a, const Car& b) {
        if (a.rank != b.rank) return a.rank < b.rank;
        if (a.arr != b.arr) return a.arr < b.arr;
        return a.id < b.id;
    });

    vector<int> freeAt(k + 1, 0);
    int unserved = (int)cars.size();

    for (int t = 0; t <= maxT; t++) {
        vector<int> upcoming(k + 1, INT_MAX);

        for (const auto& s : slots) {
            if (s.s == t) {
                freeAt[s.ch] = s.e;
            } else if (s.s > t && s.s < upcoming[s.ch]) {
                upcoming[s.ch] = s.s;
            }
        }

        for (int ch = 1; ch <= k; ch++) {
            if (freeAt[ch] > t) continue;

            for (auto& car : cars) {
                if (car.done || t < car.arr || t > car.exp) continue;
                if (t + car.len > upcoming[ch]) continue;

                car.done = true;
                freeAt[ch] = t + car.len;
                if (t - car.arr > bestWait) bestWait = t - car.arr;
                unserved--;
                break;
            }
        }
    }

    cout << bestWait << ' ' << unserved << '\n';
    return 0;
}