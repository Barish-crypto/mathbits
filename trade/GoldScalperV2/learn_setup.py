"""Score a setup from closed trades only. The exit price is the label, never a feature."""
import math

MIN_EXAMPLES = 80
MIN_EACH_CLASS = 8
THRESHOLD = 0.55
EPOCHS = 200
LEARNING_RATE = 0.2
L2 = 0.01
N_FEATURES = 10


def label_from_net(net):
    return 1 if net > 0.0 else 0


def ready_to_score(nets):
    """Need 80 finished trades and at least 8 wins and 8 losses before a score can block an entry."""
    if len(nets) < MIN_EXAMPLES:
        return False
    wins = sum(1 for net in nets if net > 0.0)
    losses = len(nets) - wins
    return wins >= MIN_EACH_CLASS and losses >= MIN_EACH_CLASS


def _sigmoid(value):
    if value >= 0.0:
        return 1.0 / (1.0 + math.exp(-value))
    exp_value = math.exp(value)
    return exp_value / (1.0 + exp_value)


def fit_model(examples):
    """examples are rows of 10 readings known at entry, then the closed net."""
    nets = [row[N_FEATURES] for row in examples]
    if not ready_to_score(nets):
        return {"ready": False, "count": len(examples), "threshold": THRESHOLD}
    count = len(examples)
    mean = []
    scale = []
    for index in range(N_FEATURES):
        average = sum(row[index] for row in examples) / count
        variance = sum((row[index] - average) ** 2 for row in examples) / count
        mean.append(average)
        scale.append(math.sqrt(variance) if variance > 1e-12 else 1.0)
    weight = [0.0] * N_FEATURES
    bias = 0.0
    labels = [float(label_from_net(net)) for net in nets]
    for _ in range(EPOCHS):
        grad_bias = 0.0
        grad_weight = [0.0] * N_FEATURES
        for row, label in zip(examples, labels):
            scaled = [(row[index] - mean[index]) / scale[index] for index in range(N_FEATURES)]
            total = bias + sum(weight[index] * scaled[index] for index in range(N_FEATURES))
            error = _sigmoid(total) - label
            grad_bias += error
            for index in range(N_FEATURES):
                grad_weight[index] += error * scaled[index]
        bias -= LEARNING_RATE * grad_bias / count
        for index in range(N_FEATURES):
            weight[index] -= LEARNING_RATE * (grad_weight[index] / count + L2 * weight[index])
    return {
        "ready": True,
        "count": count,
        "threshold": THRESHOLD,
        "mean": mean,
        "scale": scale,
        "weight": weight,
        "bias": bias,
    }


def score_features(features, model):
    if not model.get("ready"):
        return None
    total = model["bias"]
    for index in range(N_FEATURES):
        scaled = (features[index] - model["mean"][index]) / model["scale"][index]
        total += model["weight"][index] * scaled
    return _sigmoid(total)


def entry_allowed(features, model):
    """A missing model leaves the written rules in charge."""
    if not model.get("ready"):
        return True
    return score_features(features, model) >= model["threshold"]
