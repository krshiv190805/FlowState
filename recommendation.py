import numpy as np
import json
from pathlib import Path
from functools import lru_cache
import db

def get_profile_features(pref):
    if pref['preferred_study_time'] == 'Morning':
        pst = 8.0
        wake = 6.0
    elif pref['preferred_study_time'] == 'Afternoon':
        pst = 14.0
        wake = 7.5
    else:
        pst = 20.0
        wake = 9.0
    sleep_time = (24.0 - pref['sleep_hours'] + wake) % 24
    return [pst, sleep_time, wake, pref['study_hours_per_day']]

def get_learning_profile(user_id):
    records = db.execute_query("SELECT * FROM preferences")
    if not records or len(records) < 3:
        return "Night Learner"

    feature_matrix = np.array([get_profile_features(r) for r in records])
    
    # Seeded k-means++ followed by Lloyd iterations on the four profile features.
    rng = np.random.RandomState(42)
    centers = [feature_matrix[rng.choice(len(records), p=np.full(len(records), 1/len(records)))]]
    for _ in range(2):
        distances = np.min(((feature_matrix[:, None] - centers)**2).sum(axis=2), axis=1)
        candidates = np.searchsorted(distances.cumsum(), rng.uniform(size=3) * distances.sum())
        options = feature_matrix[candidates.clip(max=len(records)-1)]
        costs = np.minimum(distances[:, None], ((feature_matrix[:, None] - options)**2).sum(axis=2))
        centers.append(options[costs.sum(axis=0).argmin()])
    centers = np.array(centers)
    for _ in range(300):
        labels = ((feature_matrix[:, None] - centers)**2).sum(axis=2).argmin(axis=1)
        updated = np.array([feature_matrix[labels == i].mean(axis=0) if i in labels else center
                            for i, center in enumerate(centers)])
        if np.allclose(updated, centers):
            break
        centers = updated
    centroids_study_start = centers[:, 0]
    sorted_clusters = np.argsort(centroids_study_start)
    
    cluster_mapping = {
        sorted_clusters[0]: "Morning Learner",
        sorted_clusters[1]: "Afternoon Learner",
        sorted_clusters[2]: "Night Learner"
    }
    
    for index, record in enumerate(records):
        if record['user_id'] == user_id:
            return cluster_mapping[labels[index]]
    return "Night Learner"

@lru_cache(maxsize=1)
def forest():
    return json.loads(Path(__file__).with_name("forest.json").read_text())


def predict_productivity(sleep, study, gym, assignments, classes, breaks):
    features = np.array([sleep, study, gym, assignments, classes, breaks], dtype=np.float32)
    predictions = []
    for tree in forest():
        node = 0
        while tree[node][0] >= 0:
            feature, threshold, left, right, _ = tree[node]
            node = left if float(features[feature]) <= threshold else right
        predictions.append(tree[node][4])
    score_pred = sum(predictions) / len(predictions)

    suggestions = []
    if sleep < 7.0:
        suggestions.append("Increase sleep by 1 hour.")
    if study > 6.0:
        suggestions.append("Reduce continuous study sessions.")
    if study < 3.0:
        suggestions.append("Allocate more dedicated study slots to stay on track.")
    if gym < 0.8:
        suggestions.append("Schedule short gym blocks to boost energy levels.")
        
    return int(score_pred), suggestions

