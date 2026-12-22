import os
from flask import Flask, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)


@app.route("/health", methods=["GET"])
def health_check():
    return jsonify(
        {
            "status": "ok",
            "service": "pantrix-ml-service",
            "model_loaded": os.path.exists("models/consumption_model.joblib"),
        }
    ), 200


if __name__ == "__main__":
    port = int(os.environ.get("ML_PORT", 5001))
    app.run(host="0.0.0.0", port=port, debug=True)
