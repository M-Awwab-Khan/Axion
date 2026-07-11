import os

from agents.diagram.llm import _model_from_env


def classifier_model():
    return _model_from_env(os.getenv("VISUALIZER_CLASSIFIER_MODEL"), temperature=0)


def generator_model():
    return _model_from_env(os.getenv("VISUALIZER_GENERATOR_MODEL"), temperature=0.2)
