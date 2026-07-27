import os

from core.llm import create_chat_model


def classifier_model():
    return create_chat_model(os.getenv("VISUALIZER_CLASSIFIER_MODEL"), temperature=0)


def generator_model():
    return create_chat_model(os.getenv("VISUALIZER_GENERATOR_MODEL"), temperature=0.2)
